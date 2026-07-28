package com.genuinemuffinman.mealapp.data.local

import com.google.common.truth.Truth.assertThat
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Test

class GroceryListItemDaoTest {
    private lateinit var db: MealAppDatabase
    private lateinit var dao: GroceryListItemDao

    @Before
    fun setup() {
        db = Room.inMemoryDatabaseBuilder(
            androidx.test.core.app.ApplicationProvider.getApplicationContext(),
            MealAppDatabase::class.java
        ).build()
        dao = db.groceryListItemDao()
    }

    @Test
    fun crudRoundtrip() = runBlocking {
        val item = GroceryListItem(
            name = "bread",
            quantity = 1.0,
            unit = "loaf",
            category = "bakery",
            source = ItemSource.MANUAL
        )
        val id = dao.insert(item)
        val fetched = dao.getById(id)
        assertThat(fetched).isNotNull()

        dao.update(fetched!!.copy(isChecked = true))
        assertThat(dao.getById(id)!!.isChecked).isTrue()

        dao.deleteById(id)
        assertThat(dao.getById(id)).isNull()
    }

    @Test
    fun observeAllOrderedByCategoryThenChecked() = runBlocking {
        dao.insert(GroceryListItem("x", 1.0, "u", "bakery", isChecked = true, ItemSource.MANUAL))
        dao.insert(GroceryListItem("y", 1.0, "u", "bakery", isChecked = false, ItemSource.MANUAL))
        dao.insert(GroceryListItem("z", 1.0, "u", "dairy", isChecked = false, ItemSource.MANUAL))
        val all = dao.observeAll().first()
        assertThat(all.map { it.name }).containsExactly("z", "y", "x").inOrder()
    }
}
